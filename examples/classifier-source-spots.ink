@startuml
class "Audit case" as Case <<(Q,#eba77e) checked>>
record "Signed record" as Record <<(A,deepskyblue) archived>> <<(B,#dfebc2)>>
Case --> Record : close evidence
@enduml
