        #if DEBUG && targetEnvironment(simulator)
        if let raw = ProcessInfo.processInfo.environment["VAPOR_SIM_REVIEWED_LOCATOR"],
           let data = ReviewedLocatorImport.sessions(Data(raw.utf8)),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
           obj["host_id"] as? String == "mac1" {
            do {
                try KeychainTokenStore().save(token: "vpt_" + String(repeating: "1", count: 64))
                try KeychainTokenStore(service: "town.vapor.sessions", account: "paired-locator")
                    .save(token: String(decoding: data, as: UTF8.self))
                IOSReviewedSessions.isSelected = true
            } catch {
                fatalError("isolated simulator fixture could not initialize the signed-in keychain")
            }
        }
        #endif
