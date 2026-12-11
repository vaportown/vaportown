// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

// Compiled only into the disposable host test, after its HOME, origin and host id checks.
#[cfg(test)]
fn seed_paired_fuel_fixture(home: &std::path::Path) {
    use serde_json::json;
    use vapor_proto::{HostId, TaskRecord, missions::*, session_views::*};
    use vapor_store::VaporStore;
    const HOST: &str = "mac1";
    fn launch(db: &VaporStore, when: u64, cost: Option<i64>) -> String {
        let run = db.mission_admit(HOST, when).unwrap().unwrap();
        let t:TaskRecord=serde_json::from_value(json!({"id":run.id,"title":"Synthetic private description","prompt":"synthetic undisclosed text","cwd":"/demo","project":"demo","rex_session":"fixture","state":"launching","headline":"Fixture","provider":"codex","created_at_secs":when,"updated_at_secs":when,"host_id":HOST})).unwrap();
        assert!(
            db.mission_claim_launch_with_task(HOST, &run.id, &t)
                .unwrap()
        );
        db.mission_checkpoint(
            HOST,
            &MissionCheckpoint {
                run_id: run.id.clone(),
                result: "Fixture measured".into(),
                goals: vec![],
                next_wake: MissionWake::At {
                    at_secs: when + 100,
                },
                next_work_class: None,
            },
            when,
        )
        .unwrap();
        db.mission_settle(HOST, &run.id, cost, when).unwrap();
        run.id
    }

    if home.join("fuel-selection.json").exists() {
        return;
    }
    let state = crate::state::DaemonState::new(
        Default::default(),
        Some(home.join(".config/vapor/pool.json")),
        None,
    )
    .with_host_id(HostId(HOST.into()))
    .with_home_dir(home.to_path_buf());
    let db = state.vapor_store().unwrap();
    let when = 1_800_000_000;
    let brief = MissionBrief {
        title: "Synthetic Fuel".into(),
        project: "demo".into(),
        cwd: "/demo".into(),
        instructions: "No process dispatch".into(),
        source_task_id: None,
        spare_capacity: None,
        work_class: WorkClass::Taste,
        daily_microfuel: 8640000000,
        capacity_microfuel: 90000000,
        estimate_microfuel: 1000,
        wake: MissionWake::At { at_secs: when },
    };
    db.mission_command(
        HOST,
        &MissionCommand {
            request_id: "create".into(),
            mission_id: "demo-mission".into(),
            host: HOST.into(),
            expected_revision: 0,
            action: MissionAction::Create { brief },
        },
        when,
    )
    .unwrap();
    let mut reviewed = vec![];
    let parent = db
        .create_session_view(&CreateSessionView {
            host_id: HOST.into(),
            project: "demo".into(),
            instance_id: "fixture".into(),
        })
        .unwrap()
        .unwrap();
    for (i, cost) in [Some(455000), None, Some(0), Some(6500000)]
        .into_iter()
        .enumerate()
    {
        let id = launch(&db, when + i as u64 * 100, cost);
        let prepared = db
            .prepare_session_view(
                &PrepareSessionView {
                    host_id: HOST.into(),
                    grant_id: parent.grant_id.clone(),
                    task_id: id,
                    mode: SessionViewMode::Live,
                    name: Some("Reviewed pass".into()),
                    project_label: None,
                },
                &|_| Ok(true),
            )
            .unwrap()
            .unwrap();
        assert!(
            db.admit_session_view(
                &AdmitSessionView {
                    host_id: HOST.into(),
                    grant_id: parent.grant_id.clone(),
                    receipt: prepared.receipt
                },
                &|_| Ok(true)
            )
            .unwrap()
        );
        if i < 3 {
            reviewed.push(SessionViewTarget {
                id: prepared.row.id,
                revision: prepared.row.revision,
            });
        }
    }
    std::fs::write(home.join("fuel-selection.json"),serde_json::to_vec(&json!({"host_id":HOST,"sessions_grant_id":parent.grant_id,"rows":reviewed,"window":{"start_secs":when,"bucket_secs":100,"buckets":4}})).unwrap()).unwrap();
}
