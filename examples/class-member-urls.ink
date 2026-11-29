@startuml
skinparam topurl https://example.org/warehouse/
class "Dispatch plan" as Dispatch [[dispatch]] {
  - parcels: Integer [[[inventory{Current inventory}]]]
  + open(): Receipt [[[https://example.org/reference/receipts]]]
  Route [[warehouse-map map]] before inspection [[[routing]]]
}
Dispatch : + seal(): Receipt [[[{Choose the seal specified on the receipt}]]]
@enduml
