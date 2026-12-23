package com.muamalat.mdirect.model.master;

import java.time.*;
import java.util.*;

public record StatusLookup(UUID id, String code, String name, String statusClassCode) {}
