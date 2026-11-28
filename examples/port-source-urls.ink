@startuml
component "Parcel sorter" as Sorter {
  portin "Awaiting dispatch" as waiting [[https://example.org/dispatch{Dispatch guide}]] #mistyrose
  portout "Pickup [[https://example.org/collection schedule]]" as pickup
}
component Desk
component Driver
Desk --> waiting
pickup --> Driver
url for pickup is [[https://example.org/warehouse]]
@enduml
