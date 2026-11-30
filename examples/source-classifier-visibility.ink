@startuml
+class "Pickup desk" as Desk {
  - seal: Seal
  + recordPickup()
}
- abstract Manifest {
  + review()
}
#class Archive
~interface "Seal reader" as Reader
Desk --> Manifest : opens
Desk ..> Reader : reads
Manifest --> Archive : stores
@enduml
