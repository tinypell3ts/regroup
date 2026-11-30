use std::fs;
use std::io::ErrorKind;
use std::path::PathBuf;

use tauri::ipc::{InvokeBody, Request, Response};
use tauri::State;

use crate::db::valid_name;

// Photos and files on notes, kept on the device by the SHA-256 hash of
// their content, one folder per space. The front end hashes, queues and
// syncs them (packages/core/src/file-sync.ts); this only keeps them.
// Bytes cross the bridge as they are, not as JSON, as files are large.
pub struct Files {
    dir: PathBuf,
}

/// Far more than any file a note may hold, which is 25 MB.
const MAX_BYTES: usize = 26 * 1024 * 1024;

impl Files {
    pub fn new(dir: PathBuf) -> Self {
        Files { dir }
    }

    fn path(&self, space: &str, hash: &str) -> Result<PathBuf, String> {
        if !valid_name(space) || !valid_hash(hash) {
            return Err("not a file's name".into());
        }
        Ok(self.dir.join(space).join(hash))
    }

    fn has(&self, space: &str, hash: &str) -> Result<bool, String> {
        Ok(self.path(space, hash)?.is_file())
    }

    fn read(&self, space: &str, hash: &str) -> Result<Vec<u8>, String> {
        fs::read(self.path(space, hash)?).map_err(|e| e.to_string())
    }

    // Written beside it first, then renamed, so a file is never half there.
    fn write(&self, space: &str, hash: &str, bytes: &[u8]) -> Result<(), String> {
        if bytes.len() > MAX_BYTES {
            return Err("too big a file".into());
        }
        let path = self.path(space, hash)?;
        let folder = path.parent().ok_or("no folder")?;
        fs::create_dir_all(folder).map_err(|e| e.to_string())?;
        let partial = folder.join(format!("{hash}.part"));
        fs::write(&partial, bytes).map_err(|e| e.to_string())?;
        fs::rename(&partial, &path).map_err(|e| e.to_string())
    }

    fn delete_all(&self) -> Result<(), String> {
        match fs::remove_dir_all(&self.dir) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }
}

/// A file's name is its SHA-256 hash: 64 lowercase hex characters.
fn valid_hash(hash: &str) -> bool {
    hash.len() == 64 && hash.bytes().all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
}

#[tauri::command]
pub fn file_has(files: State<Files>, space: String, hash: String) -> Result<bool, String> {
    files.has(&space, &hash)
}

#[tauri::command]
pub fn file_read(files: State<Files>, space: String, hash: String) -> Result<Response, String> {
    Ok(Response::new(files.read(&space, &hash)?))
}

/// The file's bytes are the request's body; its space and hash are headers.
#[tauri::command]
pub fn file_write(files: State<Files>, request: Request) -> Result<(), String> {
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("send the file's bytes".into());
    };
    let header = |name: &str| request.headers().get(name).and_then(|v| v.to_str().ok()).map(str::to_owned).ok_or(format!("no {name}"));
    files.write(&header("regroup-space")?, &header("regroup-hash")?, bytes)
}

#[tauri::command]
pub fn files_delete_all(files: State<Files>) -> Result<(), String> {
    files.delete_all()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp() -> Files {
        let dir = std::env::temp_dir().join(format!("regroup-files-test-{}-{:?}", std::process::id(), std::thread::current().id()));
        let _ = fs::remove_dir_all(&dir);
        Files::new(dir)
    }

    const SPACE: &str = "0193f6c2-7a1e-7c3d-9f00-1a2b3c4d5e6f";

    #[test]
    fn names_are_checked_before_they_reach_a_path() {
        let files = temp();
        let hash = "a".repeat(64);
        assert!(files.path(SPACE, &hash).is_ok());
        for (space, hash) in [("../x", hash.as_str()), (SPACE, "../../secret"), (SPACE, &"A".repeat(64)), (SPACE, &"a".repeat(63)), (SPACE, &format!("{}/", "a".repeat(63)))] {
            assert!(files.path(space, hash).is_err(), "{space} {hash}");
        }
    }

    #[test]
    fn a_file_is_kept_whole_and_read_back() {
        let files = temp();
        let hash = "b".repeat(64);
        assert_eq!(files.has(SPACE, &hash), Ok(false));
        files.write(SPACE, &hash, b"a scan").unwrap();
        assert_eq!(files.has(SPACE, &hash), Ok(true));
        assert_eq!(files.read(SPACE, &hash), Ok(b"a scan".to_vec()));
        assert!(!files.dir.join(SPACE).join(format!("{hash}.part")).exists());
    }

    #[test]
    fn each_space_has_its_own_files() {
        let files = temp();
        let hash = "c".repeat(64);
        files.write(SPACE, &hash, b"ours").unwrap();
        assert_eq!(files.has("another-space", &hash), Ok(false));
    }

    #[test]
    fn too_big_a_file_is_refused() {
        let files = temp();
        assert!(files.write(SPACE, &"d".repeat(64), &vec![0; MAX_BYTES + 1]).is_err());
    }

    #[test]
    fn deleting_all_removes_every_file() {
        let files = temp();
        files.write(SPACE, &"e".repeat(64), b"gone").unwrap();
        files.delete_all().unwrap();
        assert_eq!(files.has(SPACE, &"e".repeat(64)), Ok(false));
        files.delete_all().unwrap();
    }
}
