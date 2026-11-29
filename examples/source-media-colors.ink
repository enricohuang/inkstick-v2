@startuml
title Ferry release
<style>
  document { BackgroundColor #ebf3d0 }
  title { FontColor #28344d }
  arrow { LineColor #b43750 }
  @media (prefers-color-scheme:dark) {
    document { BackgroundColor #213a44 }
    title { FontColor #bde3fc }
    arrow { LineColor #456abf }
  }
</style>
class "Gate register" as Register
class "Ferry permit" as Permit
Register --> Permit : check clearance
@enduml
