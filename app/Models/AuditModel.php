<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class AuditModel extends Model
{
    protected $table         = 'audit_logs';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = false;
    protected $allowedFields = ['actor_id','actor_name','action','target','ip_address','created_at'];
}
