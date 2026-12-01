@startuml
skinparam DefaultFontSize 20
skinparam class {
  attribute {
    FontSize 23
  }
}
skinparam ClassStereotypeFontSize 29
class Transfer <<Verified>> {
  +reference : ParcelId
  +dispatch() : Receipt
}
class Receipt
Transfer --> Receipt : issues
@enduml
