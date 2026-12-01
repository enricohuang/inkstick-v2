@startuml
set namespaceSeparator ::
title Shift handoff
component "Dispatch cart" as Cart
package Hub {
  rectangle "Evening station" as Station {
    portin "Manifest intake" as drop
  }
}
Cart --> "Hub::Station::drop" : Transfer the batch
note right of "Hub::Station::drop" : Keep the signed manifest
@enduml
