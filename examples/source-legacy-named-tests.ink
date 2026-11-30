title Audit a delivery record
(*) --> "Open the audit" as audit
audit if "Does the manifest match?" then
-->[yes] "Record the result" as record
else
-->[no] "Request a corrected manifest"
--> record
endif
record --> (*)
