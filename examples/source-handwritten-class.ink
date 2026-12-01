@startuml
class SealRecord {
  +reference : String
  !option handwritten true
  +sealed : Boolean
}
class Manifest
Manifest -- SealRecord : confirms loading
@enduml
