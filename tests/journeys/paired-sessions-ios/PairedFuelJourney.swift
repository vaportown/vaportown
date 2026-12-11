// Copyright 2026 XTE Industries LLC
// SPDX-License-Identifier: FSL-1.1-MIT

import XCTest

@MainActor
final class PairedFuelJourney: XCTestCase {
    func testPairedFuelThroughLocalWorkerd() throws {
        continueAfterFailure = false
        let path = try XCTUnwrap(ProcessInfo.processInfo.environment["VAPOR_SIM_READY"])
        let ready = URL(fileURLWithPath: path)
        let config = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: ready)) as? [String: Any])
        let sessions = try XCTUnwrap(config["locator"] as? [String: Any])
        let row = try XCTUnwrap(config["row"] as? [String: Any])
        let rowID = try XCTUnwrap(row["id"] as? String)
        let chart = try XCTUnwrap(config["chart"] as? [String: Any])
        let mark = try XCTUnwrap(chart["mark"] as? [String: Any])
        let markID = try XCTUnwrap(mark["id"] as? String)
        let directory = ready.deletingLastPathComponent()
        let app = XCUIApplication()
        app.launchArguments = ["-vapor.sessions.reviewed-mode", "YES"]
        app.launchEnvironment["VAPOR_PAIRED_SIM_ORIGIN"] = try XCTUnwrap(config["origin"] as? String)
        app.launchEnvironment["VAPOR_SIM_REVIEWED_LOCATOR"] = String(decoding: try JSONSerialization.data(withJSONObject: sessions), as: UTF8.self)
        let sourceRow = app.buttons["scoped-sessions-row-" + rowID]
        let total = app.staticTexts["scoped-fuel-total"]
        let point = app.buttons["scoped-fuel-" + markID]

        func command(_ name: String) throws {
            try Data().write(to: directory.appendingPathComponent(name))
            let ack = directory.appendingPathComponent(name + "-ack")
            let result = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
                FileManager.default.fileExists(atPath: ack.path)
            }, object: nil)
            XCTAssertEqual(XCTWaiter.wait(for: [result], timeout: 35), .completed, name)
        }
        func tap(_ id: String) {
            let button = app.buttons[id]
            XCTAssertTrue(button.waitForExistence(timeout: 15), id)
            button.tap()
        }
        func pick(_ prefix: String) {
            let file = app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", prefix)).firstMatch
            if !file.waitForExistence(timeout: 2) {
                // The document extension may attach after the containing sheet appears.
                // Its bottom Browse tab and navigation back button can have the same title.
                let browse = app.tabBars.buttons.matching(NSPredicate(format: "label == %@", "Browse")).firstMatch
                XCTAssertTrue(browse.waitForExistence(timeout: 15), "Files navigation")
                if !browse.isSelected { browse.tap() }
                let local = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "On My iPhone")).firstMatch
                if !file.exists && local.waitForExistence(timeout: 8) { local.tap() }
            }
            XCTAssertTrue(file.waitForExistence(timeout: 10), prefix)
            file.tap()
        }
        func openChart() {
            tap("scoped-fuel-edit")
            tap("scoped-fuel-review")
            tap("scoped-fuel-apply")
            XCTAssertFalse(total.exists)
        }
        func expectAggregate() {
            XCTAssertTrue(total.waitForExistence(timeout: 27))
            XCTAssertEqual(total.label, "0.455 Fuel measured · 2 measured passes · 1 unpriced")
            XCTAssertTrue(point.exists)
        }
        func expectNoValue() {
            let status = app.staticTexts["scoped-fuel-state"]
            let predicate = NSPredicate { _, _ in
                status.exists && status.label == "Fuel view unavailable." && !total.exists && !point.exists
            }
            XCTAssertEqual(XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: predicate, object: nil)], timeout: 25), .completed)
        }

        app.launch()
        app.launchEnvironment.removeValue(forKey: "VAPOR_SIM_REVIEWED_LOCATOR")
        XCTAssertTrue(sourceRow.waitForExistence(timeout: 30))
        try command("layout-offline")
        let status = app.staticTexts["scoped-sessions-state"]
        let offline = XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in
            status.exists && ["Disconnected", "Sessions view unavailable"].contains(status.label) && !sourceRow.exists
        }, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [offline], timeout: 25), .completed)
        XCTAssertTrue(app.buttons["scoped-sessions-open-layout"].isHittable)
        tap("scoped-sessions-open-layout")
        pick("Prior-sessions-qa")
        XCTAssertTrue(app.buttons["scoped-sessions-restore-layout"].waitForExistence(timeout: 10))
        openChart()
        XCTAssertFalse(sourceRow.exists)
        tap("scoped-fuel-restore")
        try command("layout-online")
        XCTAssertTrue(sourceRow.waitForExistence(timeout: 30))
        XCTAssertTrue(sourceRow.label.contains("Conversation"))
        openChart()
        tap("scoped-fuel-open")
        pick("Fuel-review-qa")
        expectAggregate()
        point.tap()
        XCTAssertTrue(point.isSelected)
        XCTAssertTrue(app.staticTexts["scoped-fuel-read-only"].waitForExistence(timeout: 5))
        XCTAssertFalse(app.buttons["scoped-fuel-prepare"].exists)
        try command("fuel-read")
        try command("fuel-disconnect")
        tap("scoped-fuel-refresh")
        expectNoValue()
        try command("fuel-reconnect")
        tap("scoped-fuel-refresh")
        expectAggregate()
        app.terminate()
        try command("fuel-revoke")
        app.launch()
        XCTAssertTrue(sourceRow.waitForExistence(timeout: 30))
        openChart()
        tap("scoped-fuel-open")
        pick("Fuel-review-qa")
        expectNoValue()
        app.terminate()
        try command("done")
    }
}
