@startuml
component "Sorting yard" as Yard {
  portin "Scan intake" as intake
  portout "Released crate" as dispatch
}
component Carrier
component Archive
Carrier --> intake : inbound label
dispatch --> Archive : release receipt
@enduml
