@startuml
title Parcel transfer
namespace Receiving {
  class "Inbound queue" as Queue
}
namespace Dispatch {
  class "Outbound queue" as Queue
}
Receiving.Queue --> .Dispatch.Queue : transfer
@enduml
