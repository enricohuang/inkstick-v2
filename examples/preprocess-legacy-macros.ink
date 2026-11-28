!define LABEL(ITEM,STATUS) ITEM is STATUS
!define STATION Review
Intake -> Review : LABEL(Parcel, ready) at STATION
Review --> Intake : LABEL(Receipt, copied)
