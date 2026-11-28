@startuml
skinparam arrow {
  FontName Editorial
}
class Release
class Receipt
Release [batch code] "issuer" --> "signed copy" Receipt : signs receipt
@enduml
