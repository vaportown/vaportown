// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import XCTest

@MainActor
final class PairedSessionsJourney: XCTestCase {
    /// The companion process owns just one synthetic host, worker and temporary control directory.
    func testPairedSessionsThroughLocalWorkerd() throws {
        continueAfterFailure = false
        let ready = URL(fileURLWithPath: try XCTUnwrap(ProcessInfo.processInfo.environment["VAPOR_SIM_READY"]))
        let fixture = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: ready)) as? [String: Any])
        let locator = try XCTUnwrap(fixture["locator"] as? [String: Any])
        XCTAssertEqual(locator["host_id"] as? String, "mac1")
        let row = try XCTUnwrap(fixture["row"] as? [String: Any])
        let id = try XCTUnwrap(row["id"] as? String)
        let app = XCUIApplication()
        app.launchArguments = ["-vapor.sessions.reviewed-mode", "YES"]
        app.launchEnvironment["VAPOR_PAIRED_SIM_ORIGIN"] = try XCTUnwrap(fixture["origin"] as? String)
        app.launchEnvironment["VAPOR_SIM_REVIEWED_LOCATOR"] = String(decoding: try JSONSerialization.data(withJSONObject: locator), as: UTF8.self)
        let directory = ready.deletingLastPathComponent()
        func command(_ name: String) throws {
            try Data().write(to: directory.appendingPathComponent(name))
            let ack = directory.appendingPathComponent(name + "-ack")
            let limit = Date().addingTimeInterval(30)
            while !FileManager.default.fileExists(atPath: ack.path), Date() < limit {
                RunLoop.current.run(until: Date().addingTimeInterval(0.1))
            }
            XCTAssertTrue(FileManager.default.fileExists(atPath: ack.path), "acknowledgement of " + name)
        }
        let exactRow = app.buttons["scoped-sessions-row-" + id]
        let rows = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "scoped-sessions-row-"))
        let state = app.staticTexts["scoped-sessions-state"]
        func assertState(_ description: String, _ labels: [String]) {
            let predicate = NSPredicate { _, _ in
                state.exists && labels.contains(state.label) && rows.count == 0
            }
            XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: nil)], timeout: 25), .completed, description)
        }
        func expectOriginal() {
            XCTAssertTrue(exactRow.waitForExistence(timeout: 30), app.debugDescription)
            XCTAssertTrue(exactRow.label.contains("Reviewed test row"))
            XCTAssertTrue(exactRow.label.contains("Saved"))
            XCTAssertEqual(rows.count, 1)
        }
        app.launch()
        app.launchEnvironment.removeValue(forKey: "VAPOR_SIM_REVIEWED_LOCATOR")
        expectOriginal()
        try command("subscribe")
        app.buttons["scoped-sessions-refresh"].tap()
        expectOriginal()
        exactRow.tap()
        XCTAssertTrue(exactRow.isSelected)
        app.buttons["scoped-sessions-save"].tap()
        XCTAssertTrue(app.staticTexts["Row reference saved."].waitForExistence(timeout: 5))
        app.buttons["scoped-sessions-reopen"].tap()
        XCTAssertTrue(app.staticTexts["Saved row selected."].waitForExistence(timeout: 15))
        XCTAssertTrue(exactRow.isSelected)

        try command("disconnect")
        assertState("A lost host withdraws the current projection", ["Disconnected", "Sessions view unavailable"])
        let openLayout = app.buttons["scoped-sessions-open-layout"]
        XCTAssertTrue(openLayout.isHittable)
        openLayout.tap()
        let browse = app.buttons["Browse"]
        if browse.waitForExistence(timeout: 4) { browse.tap() }
        let local = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "On My iPhone")).firstMatch
        if local.waitForExistence(timeout: 3) { local.tap() }
        let file = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "Prior-sessions-qa")).firstMatch
        XCTAssertTrue(file.waitForExistence(timeout: 10), "The Files picker shows the previous-edition layout")
        file.tap()
        let restore = app.buttons["scoped-sessions-restore-layout"]
        XCTAssertTrue(restore.waitForExistence(timeout: 12), "Offline adoption of the previous-edition layout")
        XCTAssertEqual(rows.count, 0)
        try command("reconnect")
        expectOriginal()
        XCTAssertTrue(exactRow.label.contains("Conversation"))
        restore.tap()
        let restored = NSPredicate { _, _ in
            exactRow.exists && !exactRow.label.contains("Conversation") && !restore.exists
        }
        XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: restored, object: nil)], timeout: 12), .completed)


        app.terminate()
        try command("remove")
        app.launch()
        assertState("An offline removal survives relaunch", ["No sessions in this view"])
        try command("readmit")
        let readmitted = app.buttons.matching(NSPredicate(format:"label CONTAINS %@", "Readmitted fixture row")).firstMatch
        XCTAssertTrue(readmitted.waitForExistence(timeout: 20), app.debugDescription)
        XCTAssertEqual(rows.count, 1)
        app.terminate()
        try command("revoke")
        app.launch()
        assertState("The retained public locator cannot display a revoked grant", ["Sessions view unavailable"])
        XCTAssertFalse(readmitted.exists)
        app.terminate()
        try command("done")
    }
}
