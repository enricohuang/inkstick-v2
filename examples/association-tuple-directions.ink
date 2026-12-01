@startuml
class Manifest
class Customs
class AuditLog
Manifest -- Customs : reviews
(Manifest, Customs) ..right..>AuditLog : inspection details
@enduml
