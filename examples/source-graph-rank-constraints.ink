@startuml
class Receive
class Review
class Archive
Receive -[hidden]-> Review
Review -[hidden]-> Archive
Archive -[#darkgreen,dashed,norank]-> Receive : request revision
@enduml
