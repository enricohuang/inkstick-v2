@startuml
class Manifest
class Container
class Checklist
Manifest -- Container : carries
(Manifest, Container) .. Checklist #teal <<audit>> : Review empty return
@enduml
