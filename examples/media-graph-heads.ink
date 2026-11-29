@startuml
title Strait permits
<style>
  arrow {
    LineColor #385c55
    HeadColor #315875
  }
  @media (prefers-color-scheme:dark) {
    arrow { HeadColor #bb486e }
  }
</style>
class "Permit desk" as Desk
class "Harbor authority" as Harbor
class "Release sheet" as Sheet
Desk --> Harbor : request clearance
Harbor -[#29634c]-> Sheet : sign release
@enduml
