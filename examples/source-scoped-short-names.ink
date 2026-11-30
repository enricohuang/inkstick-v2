@startuml
title Parallel receiving and dispatch
namespace Receiving {
  class "Inbound queue" as Queue
  class Router
  Router -- Queue
}
namespace Dispatch {
  class "Outbound queue" as Queue
  class Router
  Router -- Queue
}
@enduml
