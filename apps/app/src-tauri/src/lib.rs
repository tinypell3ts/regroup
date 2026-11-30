use std::sync::Mutex;

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::Deserialize;
use serde_json::{Map, Number, Value};
use tauri::{Manager, State};

mod secrets;

// The device's SQLite database. The front end decides what to run (all
// the sync rules are in TypeScript); this only runs it. One connection
// behind a lock, so a batch's transaction can't interleave with anything.
struct Db(Mutex<Connection>);

#[derive(Deserialize)]
struct Statement {
    sql: String,
    params: Vec<Value>,
}

fn to_sql(value: &Value) -> Result<SqlValue, String> {
    match value {
        Value::Null => Ok(SqlValue::Null),
        Value::Bool(b) => Ok(SqlValue::Integer(i64::from(*b))),
        Value::Number(n) => match (n.as_i64(), n.as_f64()) {
            (Some(i), _) => Ok(SqlValue::Integer(i)),
            (None, Some(f)) => Ok(SqlValue::Real(f)),
            _ => Err(format!("number out of range: {n}")),
        },
        Value::String(s) => Ok(SqlValue::Text(s.clone())),
        Value::Array(_) | Value::Object(_) => Err("lists and objects can't be SQL values".into()),
    }
}

fn from_sql(value: ValueRef) -> Value {
    match value {
        ValueRef::Null => Value::Null,
        ValueRef::Integer(i) => Value::Number(i.into()),
        ValueRef::Real(f) => Number::from_f64(f).map_or(Value::Null, Value::Number),
        ValueRef::Text(t) => Value::String(String::from_utf8_lossy(t).into_owned()),
        ValueRef::Blob(_) => Value::Null,
    }
}

fn params(values: &[Value]) -> Result<Vec<SqlValue>, String> {
    values.iter().map(to_sql).collect()
}

/// Runs every statement in one transaction: all of them happen, or none.
#[tauri::command]
fn db_batch(db: State<Db>, statements: Vec<Statement>) -> Result<(), String> {
    let mut conn = db.0.lock().map_err(|_| "the database lock was poisoned")?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    for statement in &statements {
        tx.execute(&statement.sql, params_from_iter(params(&statement.params)?))
            .map_err(|e| format!("{e} in: {}", statement.sql))?;
    }
    tx.commit().map_err(|e| e.to_string())
}

/// Runs a query and returns its rows as objects keyed by column name.
#[tauri::command]
fn db_select(db: State<Db>, sql: String, params: Vec<Value>) -> Result<Vec<Map<String, Value>>, String> {
    let conn = db.0.lock().map_err(|_| "the database lock was poisoned")?;
    let mut query = conn.prepare(&sql).map_err(|e| e.to_string())?;
    let columns: Vec<String> = query.column_names().map(str::to_string).collect();
    let mut rows = query.query(params_from_iter(self::params(&params)?)).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    while let Some(row) = rows.next().map_err(|e| e.to_string())? {
        let mut object = Map::new();
        for (i, column) in columns.iter().enumerate() {
            object.insert(column.clone(), from_sql(row.get_ref(i).map_err(|e| e.to_string())?));
        }
        out.push(object);
    }
    Ok(out)
}

fn open(app: &tauri::App) -> Result<Connection, Box<dyn std::error::Error>> {
    let dir = app.path().app_data_dir()?;
    std::fs::create_dir_all(&dir)?;
    let conn = Connection::open(dir.join("regroup.db"))?;
    // With write-ahead logging, a committed transaction survives the app
    // being killed straight afterwards.
    conn.pragma_update(None, "journal_mode", "WAL")?;
    conn.pragma_update(None, "synchronous", "NORMAL")?;
    Ok(conn)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let conn = open(app)?;
            app.manage(Db(Mutex::new(conn)));
            app.manage(secrets::Secrets(secrets::platform_store()?));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            db_batch,
            db_select,
            secrets::session_token_get,
            secrets::session_token_set,
            secrets::session_token_delete
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
