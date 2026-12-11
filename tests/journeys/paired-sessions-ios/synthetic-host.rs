// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

#[cfg(test)]
#[tokio::test]
async fn synthetic_paired_host_fixture() {
    use std::path::PathBuf;
    let home = PathBuf::from(std::env::var_os("HOME").unwrap());
    let expected =
        PathBuf::from(std::env::var_os("VAPOR_FIXTURE_HOME").expect("private fixture home"));
    assert_eq!(home, expected);
    assert_eq!(home.file_name().and_then(|s| s.to_str()), Some("host"));
    assert!(
        home.parent()
            .and_then(|p| p.file_name())
            .and_then(|s| s.to_str())
            .is_some_and(|s| s.starts_with("pair-"))
    );
    assert_eq!(
        std::fs::read_to_string(home.join(".config/vapor/host-id"))
            .unwrap()
            .trim(),
        "mac1"
    );
    assert_eq!(
        std::env::var_os("TMPDIR").as_deref(),
        Some(home.as_os_str())
    );
    let origin = std::env::var("VAPOR_FIXTURE_ORIGIN").unwrap();
    let port = origin
        .strip_prefix("http://127.0.0.1:")
        .unwrap()
        .parse::<u16>()
        .unwrap();
    assert!(port >= 1024 && std::env::var_os("VAPOR_RELAY_TOKEN").is_none());
    let sock = home.join("host.sock");
    let state = home.join(".config/vapor/pool.json");
    let cfg = parse_args(
        [
            "--socket",
            sock.to_str().unwrap(),
            "--state",
            state.to_str().unwrap(),
            "--probe-interval-secs",
            "0",
            "--relay",
            "--relay-url",
            &origin,
        ]
        .into_iter()
        .map(str::to_owned),
    )
    .unwrap();
    run(cfg).await.unwrap();
}
