@startuml
skinparam svgLinkTarget manuals
skinparam hyperlinkColor #336699
skinparam hyperlinkUnderline false

class "Receiving [[https://example.org/manual/help Help]]" as Desk [[https://example.org/manual/desk]]
class Manifest
Desk --> Manifest : records
@enduml
