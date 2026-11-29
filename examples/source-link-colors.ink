@startuml
title Harbor reference links
<style>
  element {
    FontColor #2d5246
    HyperlinkColor #2b5385
  }
  arrow { HyperlinkColor #853621 }
  @media (prefers-color-scheme:dark) {
    element { HyperlinkColor #bf4a70 }
  }
</style>
class "Permit desk" as Desk {
  Guide = [[https://example.test/permit Read permit]]
}
class "Cargo register" as Register
Desk --> Register : [[https://example.test/audit Open audit trail]]
@enduml
