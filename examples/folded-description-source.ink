@startuml
package "Dispatch archive" as Archive {
  folder "Review shelf" as Shelf {
    file "Signed docket" as Docket
  }
}
file "Delivery slip" as Slip
Slip -right-> Docket : file the signed copy
@enduml
