import Lean.Data.Json
import VaporTown.Auth

/-!
# VaporTown Lean 4 Differential Oracle CLI

Reads newline-delimited, tab-separated commands from stdin and prints one
response line per command to stdout so TypeScript property-based tests (PBT)
can run differential checks against the verified Lean 4 state machine.

## Input Wire Format (tab-separated)
- `ISSUE\t<email>\t<tokenHash>\t<nowMs>`
- `VERIFY_ML\t<tokenHash>\t<accountId>\t<sessionId>\t<nowMs>`
- `REG_PK\t<accountId>\t<credId>\t<nowMs>`
- `REG_PK\t<accountId>\t<credId>\t<publicKey>\t<label>\t<nowMs>`
- `VERIFY_PK\t<credId>\t<nextCounter>\t<sessionId>\t<nowMs>`
- `ROTATE\t<oldSessionId>\t<newSessionId>\t<nowMs>`
- `REVOKE\t<sessionId>\t<nowMs>`
- `RESET` (resets state to `emptyState` and prints `OK\tRESET`)

Blank lines and lines starting with `#` are ignored.

## Output Wire Format (tab-separated)
- `OK\t<TAG>`
- `ERR\t<ERROR_CODE>`

With --trace, each parsed command also emits a tab and JSON containing the
event (null for errors) and complete state. Use only synthetic inputs.
-/

open VaporTown.Auth
open Lean (ToJson toJson Json)

deriving instance ToJson for UserRecord, MagicLinkRecord, SessionRecord, PasskeyRecord,
  AuthMachineState, AuthEvent

private def response (res : StepResult) (trace : Bool) : String :=
  let tag := match res.outcome with
    | .ok ev => s!"OK\t{ev.toWireTag}"
    | .error code => s!"ERR\t{code.toWire}"
  if trace then
    let details := Json.mkObj [("event", toJson res.outcome.toOption), ("state", toJson res.state)]
    tag ++ "\t" ++ details.compress
  else tag

private def parseNat? (s : String) : Option Nat :=
  s.trimAscii.toString.toNat?

private def parseCommand (line : String) : Except String (Option AuthCommand) := do
  let trimmed := line.trimAscii.toString
  if trimmed.isEmpty || trimmed.startsWith "#" then
    return none
  let parts := line.splitOn "\t"
  match parts with
  | ["ISSUE", email, tokenHash, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.issueMagicLink email tokenHash nowMs)
      | none => throw "PARSE_ERROR"
  | ["VERIFY_ML", tokenHash, accountId, sessionId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.verifyMagicLink tokenHash accountId sessionId nowMs)
      | none => throw "PARSE_ERROR"
  | ["REG_PK", accountId, credId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.registerPasskey accountId credId "pk-default" "passkey" nowMs)
      | none => throw "PARSE_ERROR"
  | ["REG_PK", accountId, credId, pubKey, label, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.registerPasskey accountId credId pubKey label nowMs)
      | none => throw "PARSE_ERROR"
  | ["VERIFY_PK", credId, nextCounterStr, sessionId, nowStr] =>
      match parseNat? nextCounterStr, parseNat? nowStr with
      | some nextCounter, some nowMs =>
          return some (.verifyPasskey credId nextCounter sessionId nowMs)
      | _, _ => throw "PARSE_ERROR"
  | ["ROTATE", oldSessionId, newSessionId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.rotateSession oldSessionId newSessionId nowMs)
      | none => throw "PARSE_ERROR"
  | ["REVOKE", sessionId, nowStr] =>
      match parseNat? nowStr with
      | some nowMs => return some (.revokeSession sessionId nowMs)
      | none => throw "PARSE_ERROR"
  | _ => throw "UNKNOWN_COMMAND"

private partial def loop (trace : Bool) (stdin : IO.FS.Stream) (stdout : IO.FS.Stream)
    (state : AuthMachineState) : IO Unit := do
  let line ← stdin.getLine
  if line.isEmpty then
    return ()
  let stripped := line.dropEndWhile (fun c => c == '\n' || c == '\r') |>.toString
  if stripped.trimAscii.toString == "RESET" then
    stdout.putStrLn "OK\tRESET"
    stdout.flush
    loop trace stdin stdout emptyState
  else
    match parseCommand stripped with
    | .ok none =>
        loop trace stdin stdout state
    | .ok (some cmd) =>
        let res := step defaultAuthPolicy state cmd
        stdout.putStrLn (response res trace)
        stdout.flush
        loop trace stdin stdout res.state
    | .error errTag =>
        stdout.putStrLn s!"ERR\t{errTag}"
        stdout.flush
        loop trace stdin stdout state

def main (args : List String) : IO Unit := do
  let trace := args == ["--trace"]
  unless trace || args.isEmpty do
    throw (IO.userError "usage: vaportown-oracle [--trace]")
  let stdin ← IO.getStdin
  let stdout ← IO.getStdout
  loop trace stdin stdout emptyState
