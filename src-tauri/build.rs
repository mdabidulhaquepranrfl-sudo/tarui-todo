use std::fs;

fn main() {
    println!("cargo:rerun-if-changed=.env");
    if let Ok(contents) = fs::read_to_string(".env") {
        for line in contents.lines() {
            let trimmed = line.trim();
            if trimmed.is_empty() || trimmed.starts_with('#') {
                continue;
            }
            if let Some((key, val)) = trimmed.split_once('=') {
                let k = key.trim();
                let v = val.trim();
                if !k.is_empty() && !v.is_empty() {
                    println!("cargo:rustc-env={k}={v}");
                }
            }
        }
    }
    tauri_build::build()
}
