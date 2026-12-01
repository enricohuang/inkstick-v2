@startuml
class Transfer
Reader "2" ()-- "1" Transfer : +verify >
Transfer <<Registry>> -() Dispatch : < accept
@enduml
