@startuml
title Dispatch visibility

class "Parcel manifest" {
  - loadingCode: String
  + gate: String
  + dispatch(): Boolean
}

record Clearance <<approved>> {
  + driver: String
  + confirm(): Boolean
}

hide private members
hide "Parcel manifest" methods
hide record circle
show "Parcel manifest" methods
hide <<approved>> fields
@enduml
