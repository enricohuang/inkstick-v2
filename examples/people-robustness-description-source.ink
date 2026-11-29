@startuml
package "Audit station" as Station {
  boundary "Front counter" as Counter
  control "Check signature" as Review
  entity "Written receipt" as Receipt
}
person "Shift supervisor" as Supervisor
collections "Signed copies" as Copies
Supervisor -right-> Counter
Counter -right-> Review
Review --> Receipt
Receipt --> Copies
@enduml
