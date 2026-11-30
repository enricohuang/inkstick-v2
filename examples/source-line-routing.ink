@startuml
skinparam linetype polyline
class Despatch
class Receiving
class Buffer
class Packing
Despatch --> Receiving : stage pallet
Despatch --> Buffer : hold stock
Despatch --> Packing : close order
@enduml
