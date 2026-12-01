@startuml
skinparam Padding 4
skinparam ParticipantPadding 18
skinparam {
  Padding 6
}
title Pickup window
participant Dispatch <<Desk>>
participant Gate
group Release [North wing]
  Dispatch -> Gate : open pickup
end
caption The active rule uses a six-point text inset.
@enduml
