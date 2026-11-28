@startuml
title Routing report
class Dispatcher
json "Planned route" as Plan #aliceblue {
  "priority": "standard",
  "stops": ["Intake", "West dock"]
}
json "Selected route" as Selected <<approved>> #lightblue|lightyellow {
  "destination": "Lockers",
  "status": "ready"
}
Dispatcher --> Plan : reviews
Dispatcher --> Selected : uses
@enduml
