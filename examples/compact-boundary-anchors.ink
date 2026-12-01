@startuml
title Specimen intake
component "Courier cart" as Cart
stack "Sorting bay" as Bay {
  portin "Drop point" as drop
  component "Receiving shelf" as Shelf
}
Cart --> drop
drop --> Shelf : Record the specimen ID
@enduml
