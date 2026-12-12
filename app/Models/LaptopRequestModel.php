<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class LaptopRequestModel extends Model
{
    protected $table         = 'laptop_requests';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = true;
    protected $allowedFields = [
        'request_number', 'user_id', 'requester_name', 'requester_email', 'requester_identifier', 'department',
        'staff_type', 'usage_type', 'reason', 'current_device', 'needed_by', 'status',
        'spec_tier', 'spec_cpu', 'spec_ram', 'spec_storage', 'spec_display', 'spec_gpu', 'spec_os', 'spec_other', 'spec_budget',
        'admin_note', 'reviewed_by', 'reviewed_by_name', 'verified_at', 'decided_at',
        'letter_number', 'letter_year', 'letter_seq', 'verify_code',
        'signer_name', 'signer_nip', 'signer_title', 'signer_signature',
    ];
}
