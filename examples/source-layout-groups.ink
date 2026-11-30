@startuml
left to right direction
class Dispatcher
together {
  package Storage {
    together {
      class Cache
      class Store
    }
    Cache --> Store : update
  }
  class Archive
}
Dispatcher --> Storage.Cache : receive
Storage.Store --> Archive : copy
@enduml
