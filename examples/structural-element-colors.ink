@startuml
title Wharf inspection
<style>
  element {
    BackgroundColor #bedaee
    LineColor #2b5685
    FontColor #29743c
  }
  arrow { LineColor #bd4274 }
  @media (prefers-color-scheme:dark) {
    element {
      BackgroundColor #233f4b
      LineColor #456abf
      FontColor #cdefb9
    }
  }
</style>
class "Permit desk" as Desk {
  seal: String
}
class "Ferry gate" as Gate
Desk --> Gate: check clearance
@enduml
