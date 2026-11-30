use std::sync::Arc;

use keyring_core::{CredentialStore, Entry, Error};
use tauri::State;

// The session token, in the operating system's own store of secrets: the
// login keychain on macOS; on Android, the app's private preferences,
// encrypted with a key that never leaves the Android Keystore. Never in
// SQLite or the web view's storage, where anything that can read the
// app's files could copy it.
pub struct Secrets(pub Arc<CredentialStore>);

const SERVICE: &str = "local.regroup.planner";
const SESSION: &str = "session";

/// The platform's store, or an error on a platform that doesn't have one yet.
pub fn platform_store() -> Result<Arc<CredentialStore>, String> {
    #[cfg(target_os = "macos")]
    return Ok(apple_native_keyring_store::keychain::Store::new().map_err(|e| e.to_string())?);
    #[cfg(target_os = "android")]
    return Ok(android_native_keyring_store::Store::new().map_err(|e| e.to_string())?);
    #[cfg(not(any(target_os = "macos", target_os = "android")))]
    return Err("this platform has no keychain support yet".into());
}

fn session(store: &Arc<CredentialStore>) -> Result<Entry, String> {
    Entry::new_in_store(store, SERVICE, SESSION).map_err(|e| e.to_string())
}

pub fn get(store: &Arc<CredentialStore>) -> Result<Option<String>, String> {
    match session(store)?.get_password() {
        Ok(token) => Ok(Some(token)),
        Err(Error::NoEntry) => Ok(None),
        Err(e) => Err(e.to_string()),
    }
}

pub fn set(store: &Arc<CredentialStore>, token: &str) -> Result<(), String> {
    session(store)?.set_password(token).map_err(|e| e.to_string())
}

pub fn delete(store: &Arc<CredentialStore>) -> Result<(), String> {
    match session(store)?.delete_credential() {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

/// The saved session token, if there is one.
#[tauri::command]
pub fn session_token_get(secrets: State<Secrets>) -> Result<Option<String>, String> {
    get(&secrets.0)
}

#[tauri::command]
pub fn session_token_set(secrets: State<Secrets>, token: String) -> Result<(), String> {
    set(&secrets.0, &token)
}

/// Forgets the session token; nothing happens if there isn't one.
#[tauri::command]
pub fn session_token_delete(secrets: State<Secrets>) -> Result<(), String> {
    delete(&secrets.0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn store() -> Arc<CredentialStore> {
        keyring_core::mock::Store::new().unwrap()
    }

    #[test]
    fn nothing_saved_reads_as_none() {
        assert_eq!(get(&store()), Ok(None));
    }

    #[test]
    fn saves_replaces_and_forgets_the_token() {
        let store = store();
        set(&store, "first").unwrap();
        assert_eq!(get(&store), Ok(Some("first".into())));
        set(&store, "second").unwrap();
        assert_eq!(get(&store), Ok(Some("second".into())));
        delete(&store).unwrap();
        assert_eq!(get(&store), Ok(None));
    }

    #[test]
    fn forgetting_nothing_is_fine() {
        assert_eq!(delete(&store()), Ok(()));
    }
}
