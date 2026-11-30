@startuml
skinparam groupInheritance 2
abstract class Shipment
class "Road shipment<Key>" as Road extends Shipment implements Traceable, Assignable {
  +assign(key: Key)
}
class Rail extends Shipment implements Traceable
interface Traceable
interface Assignable
@enduml
