@startuml
class "Dispatch card" as Card <<Tracked>><<Custody record>> {
  batch: String
  confirm(seal: String)
}
interface "Seal registry" as Seal <<Control port>>
Card ..|> Seal
@enduml
