@startuml
title Intake and dispatch queues
namespace Intake {
  class Queue
  class Receiving
  Receiving --> Queue
}
namespace Dispatch {
  class Queue
  class Outbound
  Outbound --> Queue
}
class Hold
Hold --> Queue
@enduml
