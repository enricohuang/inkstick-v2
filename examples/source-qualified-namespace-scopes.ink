@startuml
title Receiving and dispatch
namespace Fleet.Receiving {
  class Manifest
  class Seal
  Manifest -- Seal
}
namespace "Outbound desk" as Fleet.Dispatch {
  class Pickup
}
class Shift
@enduml
