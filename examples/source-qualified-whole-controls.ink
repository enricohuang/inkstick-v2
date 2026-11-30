@startuml
title Receiving hold visibility
hide Receiving.Hold
namespace Receiving {
  class Hold
  class Dock
}
namespace Dispatch {
  class Hold
  hide Receiving.Dock
}
Receiving.Dock --> Dispatch.Hold
@enduml
