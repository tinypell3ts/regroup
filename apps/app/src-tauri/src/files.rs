use std::borrow::Cow;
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
    // Named copies, for opening in the device's own apps, which go by a
    // file's name to know what it is.
    open_dir: PathBuf,
    // Copies of what other apps shared, made by the Android side, until
    // they're saved into a note.
    shared_dir: PathBuf,
}

/// Far more than any file a note may hold, which is 25 MB.
const MAX_BYTES: usize = 26 * 1024 * 1024;

impl Files {
    pub fn new(dir: PathBuf, cache_dir: PathBuf) -> Self {
        Files { dir, open_dir: cache_dir.join("open"), shared_dir: cache_dir.join("shared") }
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

    // A copy under the file's own name, in a folder of its hash, made once.
    fn open_copy(&self, space: &str, hash: &str, name: &str) -> Result<PathBuf, String> {
        let kept = self.path(space, hash)?;
        let folder = self.open_dir.join(hash);
        let copy = folder.join(safe_name(name));
        if !copy.is_file() {
            fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
            fs::copy(&kept, &copy).map_err(|e| e.to_string())?;
        }
        Ok(copy)
    }

    // A shared copy, only from inside the shared folder, whatever the path says.
    fn read_shared(&self, path: &str) -> Result<Vec<u8>, String> {
        let folder = self.shared_dir.canonicalize().map_err(|_| "nothing has been shared")?;
        let file = PathBuf::from(path).canonicalize().map_err(|_| "no such shared file")?;
        if !file.starts_with(&folder) || !file.is_file() {
            return Err("not a shared file".into());
        }
        fs::read(file).map_err(|e| e.to_string())
    }

    fn clear_shared(&self) -> Result<(), String> {
        match fs::remove_dir_all(&self.shared_dir) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
            Err(e) => Err(e.to_string()),
        }
    }

    fn delete_all(&self) -> Result<(), String> {
        for dir in [&self.dir, &self.open_dir, &self.shared_dir] {
            match fs::remove_dir_all(dir) {
                Ok(()) => {}
                Err(e) if e.kind() == ErrorKind::NotFound => {}
                Err(e) => return Err(e.to_string()),
            }
        }
        Ok(())
    }
}

/// A file's name as the last part of whatever it was called, with nothing
/// that could make it a path or hide it, and not too long.
fn safe_name(name: &str) -> String {
    let last = name.rsplit(['/', '\\']).next().unwrap_or("");
    let cleaned: String = last.chars().filter(|c| !c.is_control()).collect::<String>().trim().trim_start_matches('.').chars().take(120).collect();
    if cleaned.is_empty() { "file".into() } else { cleaned }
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
    let header = |name: &str| request.headers().get(name).and_then(|v| v.to_str().ok()).map(str::to_owned).ok_or(format!("no {name}"));
    files.write(&header("regroup-space")?, &header("regroup-hash")?, &bytes_of(request.body())?)
}

/// The bytes of a request's body: as they are where the bridge carries
/// raw bytes (the Mac's), or from a list of numbers where it carries
/// JSON (Android's).
fn bytes_of(body: &InvokeBody) -> Result<Cow<'_, [u8]>, String> {
    match body {
        InvokeBody::Raw(raw) => Ok(Cow::Borrowed(raw)),
        InvokeBody::Json(list) => serde_json::from_value::<Vec<u8>>(list.clone()).map(Cow::Owned).map_err(|_| "send the file's bytes".into()),
    }
}

/// Where a named copy of the file is, to open in the device's own app.
#[tauri::command]
pub fn file_open_copy(files: State<Files>, space: String, hash: String, name: String) -> Result<String, String> {
    let copy = files.open_copy(&space, &hash, &name)?;
    copy.to_str().map(str::to_owned).ok_or_else(|| "not a path".into())
}

/// A photo or file another app shared, copied into the shared folder.
#[tauri::command]
pub fn shared_file_read(files: State<Files>, path: String) -> Result<Response, String> {
    Ok(Response::new(files.read_shared(&path)?))
}

/// Clears what was shared, once it's saved into a note (or not wanted).
#[tauri::command]
pub fn shared_files_clear(files: State<Files>) -> Result<(), String> {
    files.clear_shared()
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
        Files::new(dir.join("files"), dir.join("cache"))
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
    fn a_named_copy_is_made_once_under_a_safe_name() {
        let files = temp();
        let hash = "f".repeat(64);
        files.write(SPACE, &hash, b"%PDF").unwrap();
        let copy = files.open_copy(SPACE, &hash, "Grant guidance.pdf").unwrap();
        assert!(copy.ends_with(format!("{hash}/Grant guidance.pdf")));
        assert_eq!(fs::read(&copy).unwrap(), b"%PDF");
        assert!(copy.starts_with(&files.open_dir));
        for (name, expected) in [("../../etc/passwd", "passwd"), ("C:\\x\\letter.pdf", "letter.pdf"), (".hidden", "hidden"), ("", "file"), ("a\nb.txt", "ab.txt")] {
            assert_eq!(safe_name(name), expected, "{name:?}");
        }
        assert!(files.open_copy(SPACE, &"0".repeat(64), "missing.pdf").is_err());
    }

    #[test]
    fn bytes_arrive_raw_or_as_a_list_of_numbers() {
        assert_eq!(bytes_of(&InvokeBody::Raw(vec![1, 2, 3])).unwrap().as_ref(), &[1, 2, 3]);
        assert_eq!(bytes_of(&InvokeBody::Json(serde_json::json!([4, 5, 255]))).unwrap().as_ref(), &[4, 5, 255]);
        for wrong in [serde_json::json!({"a": 1}), serde_json::json!([256]), serde_json::json!("text")] {
            assert!(bytes_of(&InvokeBody::Json(wrong)).is_err());
        }
    }

    #[test]
    fn shared_copies_are_read_only_from_their_folder_and_cleared() {
        let files = temp();
        let photo = files.shared_dir.join("0193f6c2").join("IMG_1.jpg");
        fs::create_dir_all(photo.parent().unwrap()).unwrap();
        fs::write(&photo, b"jpeg").unwrap();
        assert_eq!(files.read_shared(photo.to_str().unwrap()), Ok(b"jpeg".to_vec()));
        files.write(SPACE, &"a".repeat(64), b"kept").unwrap();
        let outside = files.dir.join(SPACE).join("a".repeat(64));
        let sneaky = files.shared_dir.join("..").join("..").join("files").join(SPACE).join("a".repeat(64));
        for path in [outside.to_str().unwrap(), sneaky.to_str().unwrap(), "/etc/hosts"] {
            assert!(files.read_shared(path).is_err(), "{path}");
        }
        files.clear_shared().unwrap();
        assert!(files.read_shared(photo.to_str().unwrap()).is_err());
        files.clear_shared().unwrap();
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
