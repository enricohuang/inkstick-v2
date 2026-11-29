@startuml
actor/ "Records supervisor" as Records
package "Closing desk" as Desk {
  (Approve transfer)/ as (Approve)
  usecase "Record the approval" as Record
  Approve ..> Record : include
}
Records -right-> Approve : sign
@enduml
