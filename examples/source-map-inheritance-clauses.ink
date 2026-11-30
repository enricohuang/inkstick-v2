@startuml
class Shipment
interface Auditable
map "Open dispatch" as Dispatch {
  state => sealed
  slot => C4
}
map Dispatch extends Shipment implements Auditable
@enduml
