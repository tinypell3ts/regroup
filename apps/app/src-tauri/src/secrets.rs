use std::sync::Arc;

use keyring_core::{CredentialStore, Entry, Error};
use tauri::State;

// The session token, in the operating system's own store of secrets: the
// login keychain on macOS; Credential Manager on Windows; on Android, the app's private preferences,
// encrypted with a key that never leaves the Android Keystore. Never in
// SQLite or the web view's storage, where anything that can read the
// app's files could copy it.
pub struct Secrets {
    store: Arc<CredentialStore>,
    // The app's identifier, so a development build and a release build on
    // one machine keep separate tokens.
    service: String,
}

const SESSION: &str = "session";

/// The platform's store, or an error on a platform that doesn't have one yet.
pub fn platform_store() -> Result<Arc<CredentialStore>, String> {
    #[cfg(target_os = "macos")]
    return Ok(apple_native_keyring_store::keychain::Store::new().map_err(|e| e.to_string())?);
    #[cfg(target_os = "android")]
    return Ok(android_native_keyring_store::Store::new().map_err(|e| e.to_string())?);
    #[cfg(target_os = "windows")]
    return Ok(windows_native_keyring_store::Store::new().map_err(|e| e.to_string())?);
    #[cfg(not(any(target_os = "macos", target_os = "android", target_os = "windows")))]
    return Err("this platform has no keychain support yet".into());
}

impl Secrets {
    pub fn new(store: Arc<CredentialStore>, service: &str) -> Self {
        Secrets { store, service: service.to_string() }
    }

    fn session(&self) -> Result<Entry, String> {
        Entry::new_in_store(&self.store, &self.service, SESSION).map_err(|e| e.to_string())
    }

    pub fn get(&self) -> Result<Option<String>, String> {
        match self.session()?.get_password() {
            Ok(token) => Ok(Some(token)),
            Err(Error::NoEntry) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    }

    pub fn set(&self, token: &str) -> Result<(), String> {
        self.session()?.set_password(token).map_err(|e| e.to_string())
    }

    pub fn delete(&self) -> Result<(), String> {
        match self.session()?.delete_credential() {
            Ok(()) | Err(Error::NoEntry) => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// The saved session token, if there is one.
#[tauri::command]
pub fn session_token_get(secrets: State<Secrets>) -> Result<Option<String>, String> {
    secrets.get()
}

#[tauri::command]
pub fn session_token_set(secrets: State<Secrets>, token: String) -> Result<(), String> {
    secrets.set(&token)
}

/// Forgets the session token; nothing happens if there isn't one.
#[tauri::command]
pub fn session_token_delete(secrets: State<Secrets>) -> Result<(), String> {
    secrets.delete()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn secrets(store: &Arc<CredentialStore>, service: &str) -> Secrets {
        Secrets::new(store.clone(), service)
    }

    fn store() -> Arc<CredentialStore> {
        keyring_core::mock::Store::new().unwrap()
    }

    #[test]
    fn nothing_saved_reads_as_none() {
        assert_eq!(secrets(&store(), "app").get(), Ok(None));
    }

    #[test]
    fn saves_replaces_and_forgets_the_token() {
        let secrets = secrets(&store(), "app");
        secrets.set("first").unwrap();
        assert_eq!(secrets.get(), Ok(Some("first".into())));
        secrets.set("second").unwrap();
        assert_eq!(secrets.get(), Ok(Some("second".into())));
        secrets.delete().unwrap();
        assert_eq!(secrets.get(), Ok(None));
    }

    #[test]
    fn forgetting_nothing_is_fine() {
        assert_eq!(secrets(&store(), "app").delete(), Ok(()));
    }

    #[test]
    fn each_app_identifier_has_its_own_token() {
        let store = store();
        let release = secrets(&store, "local.regroup.planner");
        let dev = secrets(&store, "local.regroup.planner.dev");
        release.set("real").unwrap();
        assert_eq!(dev.get(), Ok(None));
        dev.set("local").unwrap();
        assert_eq!(release.get(), Ok(Some("real".into())));
    }
}
