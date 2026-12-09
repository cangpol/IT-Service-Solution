<?php

declare(strict_types=1);

namespace App\Models;

use CodeIgniter\Model;

class FeedbackModel extends Model
{
    protected $table         = 'feedback';
    protected $primaryKey    = 'id';
    protected $returnType    = 'array';
    protected $useTimestamps = false;
    protected $allowedFields = ['ticket_id','rating','comment','created_at'];
}
