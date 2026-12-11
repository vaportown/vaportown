        let fixture_origin = std::env::var("VAPOR_PAIRED_SIM_ORIGIN").unwrap_or_default();
        if locator.host_id != "mac1" || device_bearer != format!("vpt_{}", "1".repeat(64)) ||
            !fixture_origin.strip_prefix("http://127.0.0.1:").is_some_and(|port|
                port.parse::<u16>().is_ok_and(|n| n >= 1024 && n.to_string() == port))
        { return Err(invalid("isolated simulator fixture required")); }
        let target = transport::Endpoint::new(&fixture_origin, true, Some(device_bearer)).map_err(invalid)?;
