<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class SlaPolicyModel extends Model
{
    protected $table         = 'sla_policies';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = false;
    protected $allowedFields = ['priority','response_minutes','resolution_minutes'];
}
