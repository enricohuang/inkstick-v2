@startuml
class Manifest
class Inspector
class Receipt
Manifest -- Inspector : reviews
(Manifest, Inspector) .. "one review"/reviewer Receipt : Confirm container seal
@enduml
