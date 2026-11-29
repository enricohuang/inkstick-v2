@startuml
title Envelope archive views
class Batch
class Review
package Archive {}
Batch "7..2" --* "queue" Archive : stored with
Review <|-- Archive : shared view
Batch ..> Archive : retention policy
@enduml
