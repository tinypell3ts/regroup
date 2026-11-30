use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;

use rusqlite::types::{Value as SqlValue, ValueRef};
use rusqlite::{params_from_iter, Connection};
use serde::Deserialize;
use serde_json::{Map, Number, Value};
use tauri::State;

// The device's SQLite databases: one per space, and one for the device
// itself. The front end decides what to run (all the sync rules are in
// TypeScript); this only runs it. Each is opened on first use and kept
// open, behind one lock, so a batch's transaction can't interleave with
// anything.
pub struct Databases {
    dir: PathBuf,
    open: Mutex<HashMap<String, Connection>>,
}

impl Databases {
    pub fn new(dir: PathBuf) -> Self {
        Databases { dir, open: Mutex::new(HashMap::new()) }
    }

    fn with<T>(&self, name: &str, run: impl FnOnce(&mut Connection) -> Result<T, String>) -> Result<T, String> {
        if !valid_name(name) {
            return Err(format!("not a database name: {name:?}"));
        }
        let mut open = self.open.lock().map_err(|_| "the database lock was poisoned")?;
        if !open.contains_key(name) {
            let conn = self.connect(name)?;
            open.insert(name.to_string(), conn);
        }
        let conn = open.get_mut(name).ok_or("the database didn't open")?;
        run(conn)
    }

    fn connect(&self, name: &str) -> Result<Connection, String> {
        std::fs::create_dir_all(&self.dir).map_err(|e| e.to_string())?;
        let conn = Connection::open(self.dir.join(format!("{name}.db"))).map_err(|e| e.to_string())?;
        // With write-ahead logging, a committed transaction survives the
        // app being killed straight afterwards.
        conn.pragma_update(None, "journal_mode", "WAL").map_err(|e| e.to_string())?;
        conn.pragma_update(None, "synchronous", "NORMAL").map_err(|e| e.to_string())?;
        Ok(conn)
    }

    /// Closes every database and deletes their files: signing out.
    fn delete_all(&self) -> Result<(), String> {
        let mut open = self.open.lock().map_err(|_| "the database lock was poisoned")?;
        open.clear();
        match std::fs::remove_dir_all(&self.dir) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// Names become file names, so only lowercase letters, digits and dashes.
pub(crate) fn valid_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 64 && name.bytes().all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

#[derive(Deserialize)]
pub struct Statement {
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
pub fn db_batch(dbs: State<Databases>, name: String, statements: Vec<Statement>) -> Result<(), String> {
    dbs.with(&name, |conn| batch(conn, &statements))
}

fn batch(conn: &mut Connection, statements: &[Statement]) -> Result<(), String> {
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    for statement in statements {
        tx.execute(&statement.sql, params_from_iter(params(&statement.params)?))
            .map_err(|e| format!("{e} in: {}", statement.sql))?;
    }
    tx.commit().map_err(|e| e.to_string())
}

/// Runs a query and returns its rows as objects keyed by column name.
#[tauri::command]
pub fn db_select(dbs: State<Databases>, name: String, sql: String, params: Vec<Value>) -> Result<Vec<Map<String, Value>>, String> {
    dbs.with(&name, |conn| select(conn, &sql, &params))
}

fn select(conn: &Connection, sql: &str, values: &[Value]) -> Result<Vec<Map<String, Value>>, String> {
    let mut query = conn.prepare(sql).map_err(|e| e.to_string())?;
    let columns: Vec<String> = query.column_names().map(str::to_string).collect();
    let mut rows = query.query(params_from_iter(params(values)?)).map_err(|e| e.to_string())?;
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

/// Deletes every database on the device.
#[tauri::command]
pub fn db_delete_all(dbs: State<Databases>) -> Result<(), String> {
    dbs.delete_all()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp() -> Databases {
        let dir = std::env::temp_dir().join(format!("regroup-test-{}-{:?}", std::process::id(), std::thread::current().id()));
        let _ = std::fs::remove_dir_all(&dir);
        Databases::new(dir)
    }

    fn statement(sql: &str) -> Statement {
        Statement { sql: sql.into(), params: vec![] }
    }

    fn count(dbs: &Databases, name: &str) -> Result<Value, String> {
        let rows = dbs.with(name, |conn| select(conn, "SELECT count(*) AS n FROM t", &[]))?;
        Ok(rows.first().and_then(|row| row.get("n")).cloned().unwrap_or(Value::Null))
    }

    #[test]
    fn names_are_checked_before_they_reach_a_path() {
        for name in ["device", "0193f6c2-7a1e-7c3d-9f00-1a2b3c4d5e6f"] {
            assert!(valid_name(name), "{name}");
        }
        for name in ["", "../x", "a/b", "A", "a.b", "a b", &"a".repeat(65)] {
            assert!(!valid_name(name), "{name}");
        }
        assert!(temp().with("../x", |_| Ok(())).is_err());
    }

    #[test]
    fn each_name_is_its_own_database() {
        let dbs = temp();
        for name in ["a", "b"] {
            dbs.with(name, |conn| batch(conn, &[statement("CREATE TABLE t (x)")])).unwrap();
        }
        dbs.with("a", |conn| batch(conn, &[statement("INSERT INTO t VALUES (1)")])).unwrap();
        assert_eq!(count(&dbs, "a"), Ok(Value::from(1)));
        assert_eq!(count(&dbs, "b"), Ok(Value::from(0)));
    }

    #[test]
    fn a_failed_batch_changes_nothing() {
        let dbs = temp();
        dbs.with("a", |conn| batch(conn, &[statement("CREATE TABLE t (x)")])).unwrap();
        let failed = dbs.with("a", |conn| batch(conn, &[statement("INSERT INTO t VALUES (1)"), statement("NOT SQL")]));
        assert!(failed.is_err());
        assert_eq!(count(&dbs, "a"), Ok(Value::from(0)));
    }

    #[test]
    fn deleting_all_removes_every_database() {
        let dbs = temp();
        dbs.with("a", |conn| batch(conn, &[statement("CREATE TABLE t (x)")])).unwrap();
        dbs.delete_all().unwrap();
        assert!(!dbs.dir.exists());
        // Opening one again starts it empty.
        assert!(count(&dbs, "a").is_err());
        dbs.delete_all().unwrap();
    }
}
