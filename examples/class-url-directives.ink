@startuml
class "Receiving desk" as Desk
class Manifest
Desk --> Manifest : records
url of Manifest is [[https://example.org/warehouse/manifest{Open manifest}]]
url for Desk is [[{Ask for the receiving roster}]]
@enduml
